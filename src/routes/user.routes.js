const express = require('express');
const router = express.Router();
const { searchUsers, getUserById } = require('../controllers/user.controller');
const { protect } = require('../middleware/auth.middleware');

router.get('/search', protect, searchUsers);
router.get('/:id', protect, getUserById);

module.exports = router;