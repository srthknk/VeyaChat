const ADMIN_USERNAME = 'sarthak';
const ADMIN_EMAIL = 'sarthaknk08@gmail.com';
const ADMIN_PHONE_NUMBERS = new Set(['9322305058', '919322305058']);

const normalizePhone = (value = '') => String(value).replace(/\D/g, '').replace(/^0+/, '');
const normalizeEmail = (value = '') => String(value).trim().toLowerCase();

export const isAdminUser = (user) => (
  user?.isAdmin === true ||
  normalizeEmail(user?.googleEmail || user?.email) === ADMIN_EMAIL ||
  (
    user?.username?.toLowerCase() === ADMIN_USERNAME &&
    ADMIN_PHONE_NUMBERS.has(normalizePhone(user.mobile || user.phone))
  )
);
