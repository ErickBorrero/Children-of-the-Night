import { maybeMountPoc } from './poc/entry.js';

if (!maybeMountPoc()) {
  const params = new URLSearchParams(window.location.search);
  const role = params.get('role') || 'tv';
  if (role === 'phone') {
    import('./phone.js').then(({ startPhone }) => startPhone());
  } else {
    import('./tv.js').then(({ startTv }) => startTv());
  }
}
