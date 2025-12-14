const express = require('express');
const router = express.Router();
const {
    getTasks,
    getTask,
    createTask,
    updateTask,
    deleteTask,
    addComment,
    uploadAttachment,
    addSubtask,
    toggleSubtask
} = require('../controllers/task.controller');
const { protect } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validation.middleware');
const {
    createTaskValidator,
    taskIdValidator
} = require('../validators/task.validator');
const upload = require('../middleware/upload.middleware');

router
    .route('/')
    .get(protect, getTasks)
    .post(protect, createTaskValidator, validate, createTask);

router
    .route('/:id')
    .get(protect, taskIdValidator, validate, getTask)
    .put(protect, taskIdValidator, validate, updateTask)
    .delete(protect, taskIdValidator, validate, deleteTask);

router.post('/:id/comments', protect, taskIdValidator, validate, addComment);
router.post('/:id/attachments', protect, upload.single('file'), uploadAttachment);
router.post('/:id/subtasks', protect, taskIdValidator, validate, addSubtask);
router.put('/:id/subtasks/:subtaskId', protect, toggleSubtask);

module.exports = router;