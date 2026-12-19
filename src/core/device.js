// Phone / tablet profile (20/12/2026). A phone has ~3-6 GB RAM shared with the GPU and a browser tab is killed at
// ~1-2 GB: the full-detail city cells (L0: ~2 M vertices, ~84 MB of GPU buffers EACH) and the 4096 shadow map / MSAA HDR
// target made it crash. MOBILE only changes what a phone loads and draws; a PC is unchanged.
// ?mobile=1 forces the profile on a PC (to test), ?mobile=0 forces it off on a phone.
const q = location.search;
export const MOBILE = /[?&]mobile=1/.test(q) ? true : /[?&]mobile=0/.test(q) ? false
  : (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const TOUCH = MOBILE || /[?&]touch=1/.test(q);
