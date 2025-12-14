const express = require('express');
const router = express.Router();
const {
    getProjects,
    getProject,
    createProject,
    updateProject,
    deleteProject,
    addMember,
    removeMember
} = require('../controllers/project.controller');
const { protect } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validation.middleware');
const {
    createProjectValidator,
    projectIdValidator
} = require('../validators/project.validator');

router
    .route('/')
    .get(protect, getProjects)
    .post(protect, createProjectValidator, validate, createProject);

router
    .route('/:id')
    .get(protect, projectIdValidator, validate, getProject)
    .put(protect, projectIdValidator, validate, updateProject)
    .delete(protect, projectIdValidator, validate, deleteProject);

router.post('/:id/members', protect, projectIdValidator, validate, addMember);
router.delete('/:id/members/:userId', protect, projectIdValidator, validate, removeMember);

module.exports = router;