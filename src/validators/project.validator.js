const { body, param } = require('express-validator');

exports.createProjectValidator = [
    body('name')
        .trim()
        .notEmpty().withMessage('Project name is required')
        .isLength({ max: 100 }).withMessage('Project name cannot exceed 100 characters'),

    body('description')
        .optional()
        .trim()
        .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),

    body('status')
        .optional()
        .isIn(['active', 'archived', 'completed']).withMessage('Invalid status')
];

exports.projectIdValidator = [
    param('id')
        .isMongoId().withMessage('Invalid project ID')
];