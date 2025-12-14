const { body, param } = require('express-validator');

exports.createTaskValidator = [
    body('title')
        .trim()
        .notEmpty().withMessage('Task title is required')
        .isLength({ max: 200 }).withMessage('Title cannot exceed 200 characters'),

    body('description')
        .optional()
        .trim(),

    body('project')
        .notEmpty().withMessage('Project ID is required')
        .isMongoId().withMessage('Invalid project ID'),

    body('priority')
        .optional()
        .isIn(['low', 'medium', 'high', 'urgent']).withMessage('Invalid priority'),

    body('status')
        .optional()
        .isIn(['todo', 'in-progress', 'review', 'completed']).withMessage('Invalid status'),

    body('dueDate')
        .optional()
        .isISO8601().withMessage('Invalid date format')
];

exports.taskIdValidator = [
    param('id')
        .isMongoId().withMessage('Invalid task ID')
];