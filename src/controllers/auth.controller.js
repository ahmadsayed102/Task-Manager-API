const User = require('../models/User.model');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const jwt = require('jsonwebtoken');
const redisClient = require('../config/redis');

// Generate JWT Token
const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE
    });
};

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = asyncHandler(async (req, res, next) => {
    const { name, email, password } = req.body;

    const userExists = await User.findOne({ email });
    if (userExists) {
        return next(new ApiError(400, 'User already exists with this email'));
    }

    const user = await User.create({
        name,
        email,
        password
    });

    const token = generateToken(user._id);

    res.status(201).json(
        new ApiResponse(201, {
            user,
            token
        }, 'User registered successfully')
    );
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = asyncHandler(async (req, res, next) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password');

    if (!user || !user.isActive) {
        return next(new ApiError(401, 'Invalid credentials'));
    }

    const isPasswordMatch = await user.comparePassword(password);

    if (!isPasswordMatch) {
        return next(new ApiError(401, 'Invalid credentials'));
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id);
    user.password = undefined;

    res.status(200).json(
        new ApiResponse(200, {
            user,
            token
        }, 'Login successful')
    );
});

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
exports.logout = asyncHandler(async (req, res, next) => {
    const token = req.headers.authorization.split(' ')[1];

    const decoded = jwt.decode(token);
    const expiresIn = decoded.exp - Math.floor(Date.now() / 1000);

    await redisClient.setex(`blacklist_${token}`, expiresIn, 'true');

    res.status(200).json(
        new ApiResponse(200, null, 'Logout successful')
    );
});

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = asyncHandler(async (req, res, next) => {
    const user = await User.findById(req.user.id);

    res.status(200).json(
        new ApiResponse(200, user, 'User retrieved successfully')
    );
});

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
exports.updateProfile = asyncHandler(async (req, res, next) => {
    const fieldsToUpdate = {
        name: req.body.name,
        email: req.body.email
    };

    const user = await User.findByIdAndUpdate(
        req.user.id,
        fieldsToUpdate,
        {
            new: true,
            runValidators: true
        }
    );

    res.status(200).json(
        new ApiResponse(200, user, 'Profile updated successfully')
    );
});

// @desc    Change password
// @route   PUT /api/auth/change-password
// @access  Private
exports.changePassword = asyncHandler(async (req, res, next) => {
    const user = await User.findById(req.user.id).select('+password');

    const isMatch = await user.comparePassword(req.body.currentPassword);

    if (!isMatch) {
        return next(new ApiError(401, 'Current password is incorrect'));
    }

    user.password = req.body.newPassword;
    await user.save();

    const token = generateToken(user._id);

    res.status(200).json(
        new ApiResponse(200, { token }, 'Password changed successfully')
    );
});