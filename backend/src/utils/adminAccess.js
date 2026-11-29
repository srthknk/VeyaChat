const ADMIN_USERNAME = 'sarthak';
const ADMIN_MOBILE = '919322305058';

const normalizePhone = (value = '') => value.replace(/\D/g, '').replace(/^0+/, '');

export const isAdminUser = (user) => (
  user?.isAdmin === true ||
  (
    user?.username?.toLowerCase() === ADMIN_USERNAME &&
    normalizePhone(user.mobile) === ADMIN_MOBILE
  )
);
