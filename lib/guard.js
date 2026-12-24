const { getUserFromReq } = require('./auth');

function homeFor(role) {
  return '/campus/dashboard';
}

function requireRole(role) {
  return async function getServerSideProps({ req }) {
    const user = await getUserFromReq(req);
    if (!user) return { redirect: { destination: '/login', permanent: false } };
    if (user.role !== role) return { redirect: { destination: homeFor(user.role), permanent: false } };
    return { props: { user } };
  };
}

async function redirectIfAuthenticated({ req }) {
  const user = await getUserFromReq(req);
  if (user) return { redirect: { destination: homeFor(user.role), permanent: false } };
  return { props: {} };
}

module.exports = { requireRole, redirectIfAuthenticated, homeFor };
