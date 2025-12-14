const User = require('../models/User.model');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Search users
// @route   GET /api/users/search
// @access  Private
exports.searchUsers = asyncHandler(async (req, res, next) => {
    const { q } = req.query;

    if (!q || q.length < 2) {
        return next(new ApiError(400, 'Search query must be at least 2 characters'));
    }

    const users = await User.find({
        $or: [
            { name: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } }
        ],
        isActive: true,
        _id: { $ne: req.user.id } // Exclude current user
    })
        .select('name email avatar')
        .limit(10);

    res.status(200).json(
        new ApiResponse(200, users, 'Users retrieved successfully')
    );
});

// @desc    Get user by ID
// @route   GET /api/users/:id
// @access  Private
exports.getUserById = asyncHandler(async (req, res, next) => {
    const user = await User.findById(req.params.id).select('name email avatar role createdAt');

    if (!user) {
        return next(new ApiError(404, 'User not found'));
    }

    res.status(200).json(
        new ApiResponse(200, user, 'User retrieved successfully')
    );
});