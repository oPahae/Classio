import { useCallback, useEffect, useRef, useState } from 'react';

export class ApiClientError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(url, { method = 'GET', json, form, redirectOnAuth = true } = {}) {
  const options = { method, credentials: 'same-origin', headers: {} };
  if (json !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(json);
  } else if (form) {
    options.body = form;
  }
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new ApiClientError('Impossible de joindre le serveur. Vérifiez votre connexion.', 0);
  }
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401 && redirectOnAuth && typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    throw Object.assign(new ApiClientError((data && data.error) || 'Une erreur est survenue.', response.status), {
      slots: data?.slots,
    });
  }
  return data;
}

export function buildQuery(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function useApi(url) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!url) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    setState((current) => ({ ...current, loading: true, error: null }));
    api(url)
      .then((data) => active && setState({ data, loading: false, error: null }))
      .catch((error) => active && setState({ data: null, loading: false, error: error.message }));
    return () => {
      active = false;
    };
  }, [url]);

  const refresh = useCallback(async () => {
    if (!url) return;
    try {
      const data = await api(url);
      if (alive.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (alive.current) setState((current) => ({ ...current, loading: false, error: error.message }));
    }
  }, [url]);

  return { ...state, refresh };
}
