import { body, validationResult } from 'express-validator';
import { BIO_MAX_LENGTH } from '../config/constants.js';

export const validateUpdateProfile = [
  body('firstName').optional().trim().isLength({ max: 40 }).matches(/^[a-zA-Z ]*$/).withMessage('First name must contain letters only'),
  body('lastName').optional().trim().isLength({ max: 40 }).matches(/^[a-zA-Z ]*$/).withMessage('Last name must contain letters only'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: BIO_MAX_LENGTH })
    .withMessage(`Bio must not exceed ${BIO_MAX_LENGTH} characters`)
    .matches(/^[a-zA-Z0-9 ]*$/)
    .withMessage('Bio can only contain letters, numbers, and spaces'),
];

export const validateUserSearch = [
  body('query')
    .trim()
    .notEmpty()
    .withMessage('Search query is required')
    .isLength({ min: 2 })
    .withMessage('Search query must be at least 2 characters long'),
];

export const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array(),
    });
  }
  next();
};
