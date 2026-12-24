const { randomUUID, createHash } = require('crypto');
const { query, withTransaction } = require('./db');
const { id } = require('./validate');
const { cents, dh } = require('./money');
const { today } = require('./availability');
const { check, select, one, rows, detail } = require('./finance');

function config(centerId) {
  const env = process.env;
  const field = (k) =>
    env['PAYPAL_' + centerId + '_' + k] || (Number(env.PAYPAL_CENTER_ID) === centerId ? env['PAYPAL_' + k] : '');
  const client = field('CLIENT_ID'),
    secret = field('CLIENT_SECRET'),
    rate = Number(field('MAD_PER_EUR')),
    url = env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '');
  const live = env.PAYPAL_MODE === 'live';
  if (
    !centerId ||
    !client ||
    !secret ||
    !url ||
    !(rate >= 1 && rate <= 100 && Number(rate.toFixed(6)) === rate) ||
    (live && !url.startsWith('https://'))
  )
    return null;
  return {
    client,
    secret,
    rate,
    live,
    url,
    base: live ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
    key: createHash('sha256')
      .update(client + '|' + live)
      .digest('hex'),
  };
}
function publicConfig(c) {
  const cfg = config(c);
  return cfg ? { rate: cfg.rate, live: cfg.live } : null;
}
async function call(cfg, path, body, key) {
  const auth = await fetch(cfg.base + '/v1/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(cfg.client + ':' + cfg.secret).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000),
  });
  check(auth.ok, 'Connexion PayPal impossible. Vérifiez les identifiants du centre.');
  const token = (await auth.json()).access_token;
  const response = await fetch(cfg.base + '/v2/checkout/orders' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(key ? { 'PayPal-Request-Id': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 422 && path.endsWith('/capture')) {
    const issue = (await response.json()).details?.[0]?.issue;
    if (['INSTRUMENT_DECLINED', 'PAYER_CANNOT_PAY', 'TRANSACTION_REFUSED', 'ORDER_NOT_APPROVED'].includes(issue)) {
      await query("UPDATE paypalOrders SET status='failed' WHERE paypalId=? AND status='capturing'", [
        path.split('/')[1],
      ]);
      check(false, 'Règlement refusé. Relancez le paiement avec un autre moyen.');
    }
  }
  check(
    response.ok,
    'PayPal n’a pas confirmé cette opération. Vérifiez le paiement avant toute nouvelle tentative.',
  );
  return response.json();
}
const payable = (b) => b && !['Annulée', 'Abandonnée', 'Refusée'].includes(b.state);
async function paypal(u, x) {
  check(u.role === 'student' && u.centerId);
  const cfg = config(u.centerId);
  check(cfg, 'PayPal indisponible pour ce centre.');
  const mine = async (db, billId) =>
    one(db, select + ' WHERE b.id=? AND e.studentId=? AND e.centerId=? FOR UPDATE', [billId, u.id, u.centerId]);
  if (x.action === 'checkout') {
    const token = randomUUID(),
      amount = cents(x.amount),
      euros = Math.round(amount / cfg.rate);
    check(euros >= 1 && x.rate === cfg.rate, 'Vérifiez le montant ou actualisez le taux.');
    const billId = id(x.id);
    await withTransaction(async (db) => {
      const b = await mine(db, billId);
      check(payable(b) && amount <= (await detail(db, b)).due, 'Montant ou inscription indisponible.');
      check(
        !(await one(db, "SELECT token FROM paypalOrders WHERE billId=? AND status IN ('capturing','pending')", [
          billId,
        ])),
        'Un règlement est en cours de vérification.',
      );
      await rows(db, 'INSERT INTO paypalOrders SET ?', [
        { token, billId, amount, euros, currencyRate: cfg.rate, merchantKey: cfg.key, status: 'created' },
      ]);
    });
    const order = await call(
      cfg,
      '',
      {
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: token,
            custom_id: token,
            description: 'Classio - Facture ' + billId,
            amount: { currency_code: 'EUR', value: (euros / 100).toFixed(2) },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              shipping_preference: 'NO_SHIPPING',
              user_action: 'PAY_NOW',
              return_url: cfg.url + '/finance?retour=' + token,
              cancel_url: cfg.url + '/finance?annule=1',
            },
          },
        },
      },
      token,
    );
    const redirect = order.links?.find((l) => ['payer-action', 'approve'].includes(l.rel))?.href;
    check(
      order.id && redirect && /^https:\/\/([a-z0-9-]+\.)*paypal\.com\//i.test(redirect),
      'Redirection PayPal indisponible.',
    );
    await query("UPDATE paypalOrders SET paypalId=?,status='ready' WHERE token=?", [order.id, token]);
    return { redirect };
  }
  check(x.action === 'capture' && typeof x.token === 'string');
  const o = await withTransaction(async (db) => {
    const init = await one(db, 'SELECT billId FROM paypalOrders WHERE token=?', [x.token]);
    check(init);
    const b = await mine(db, init.billId);
    check(b);
    const ord = await one(db, 'SELECT * FROM paypalOrders WHERE token=? FOR UPDATE', [x.token]);
    check(ord.merchantKey === cfg.key && ord.paypalId, 'Commande indisponible.');
    if (ord.status === 'completed') return ord;
    if (ord.status === 'ready') {
      check(payable(b) && ord.amount <= (await detail(db, b)).due, 'Solde modifié. Aucun prélèvement lancé.');
      check(
        !(await one(db, "SELECT token FROM paypalOrders WHERE billId=? AND status IN ('capturing','pending')", [
          b.id,
        ])),
        'Paiement en cours.',
      );
    } else check(['capturing', 'pending'].includes(ord.status), 'Commande clôturée.');
    return ord;
  });
  if (o.status === 'completed') return { ok: true };
  const path = '/' + encodeURIComponent(o.paypalId);
  let order = await call(cfg, path);
  const valid = (m) => m?.currency_code === 'EUR' && cents(m.value) === o.euros;
  check(
    order.id === o.paypalId &&
      order.purchase_units?.length === 1 &&
      order.purchase_units[0].reference_id === o.token &&
      valid(order.purchase_units[0].amount),
    'Commande PayPal incohérente.',
  );
  if (order.status === 'APPROVED') {
    await withTransaction(async (db) => {
      const b = await mine(db, o.billId);
      const current = await one(db, 'SELECT status FROM paypalOrders WHERE token=? FOR UPDATE', [o.token]);
      check(current.status === 'capturing' || current.status === 'ready', 'Actualisez le paiement.');
      if (current.status === 'ready') {
        check(payable(b) && o.amount <= (await detail(db, b)).due, 'Le solde a changé.');
        check(
          !(await one(db, "SELECT token FROM paypalOrders WHERE billId=? AND status IN ('capturing','pending')", [
            b.id,
          ])),
          'Paiement en cours.',
        );
        await rows(db, "UPDATE paypalOrders SET status='capturing' WHERE token=?", [o.token]);
      }
    });
    order = await call(cfg, path + '/capture', {}, 'cap-' + o.token.slice(0, 32));
  }
  const captures = order.purchase_units?.[0]?.payments?.captures || [],
    cap = captures[0];
  if (order.status === 'VOIDED' || ['DECLINED', 'DENIED', 'FAILED'].includes(cap?.status)) {
    await query("UPDATE paypalOrders SET status='failed' WHERE token=? AND status<>'completed'", [o.token]);
    check(false, 'Paiement refusé ou annulé.');
  }
  check(
    order.id === o.paypalId && captures.length === 1 && cap.id && valid(cap.amount),
    'Aucun paiement confirmé. Vérifiez la commande.',
  );
  if (cap.status === 'PENDING') {
    await query("UPDATE paypalOrders SET status='pending' WHERE token=? AND status='capturing'", [o.token]);
    return { pending: true };
  }
  check(order.status === 'COMPLETED' && cap.status === 'COMPLETED', 'Règlement non confirmé.');
  const fresh = await withTransaction(async (db) => {
    const b = await mine(db, o.billId);
    check(b);
    const current = await one(db, 'SELECT status FROM paypalOrders WHERE token=? FOR UPDATE', [o.token]);
    if (current.status === 'completed') return false;
    check(
      ['capturing', 'pending'].includes(current.status) && o.amount <= (await detail(db, b)).due,
      'Vérification manuelle nécessaire.',
    );
    await rows(db, 'INSERT INTO ledger SET ?', [
      {
        billId: o.billId,
        kind: 'payment',
        amount: o.amount,
        dayDate: today(),
        method: cfg.live ? 'PayPal' : 'PayPal · TEST',
        memo: (o.euros / 100).toFixed(2) + ' EUR · 1 EUR = ' + o.currencyRate + ' DH',
        referenceId: cap.id,
        actor: u.id,
      },
    ]);
    await rows(db, "UPDATE paypalOrders SET status='completed' WHERE token=?", [o.token]);
    return true;
  });
  if (fresh)
    await require('./mail')
      .dispatch([[[u.id], 'Règlement PayPal confirmé', dh(o.amount), '/finance']])
      .catch(() => {});
  return { ok: true };
}
module.exports = { paypal, publicConfig };
