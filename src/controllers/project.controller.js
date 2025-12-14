const Project = require('../models/Project.model');
const Task = require('../models/Task.model');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get all projects
// @route   GET /api/projects
// @access  Private
exports.getProjects = asyncHandler(async (req, res, next) => {
    const { status, search, page = 1, limit = 10 } = req.query;

    // Build query
    const query = {
        $or: [
            { owner: req.user.id },
            { 'members.user': req.user.id }
        ]
    };

    if (status) {
        query.status = status;
    }

    if (search) {
        query.name = { $regex: search, $options: 'i' };
    }

    // Execute query with pagination
    const projects = await Project.find(query)
        .populate('owner', 'name email avatar')
        .populate('members.user', 'name email avatar')
        .sort({ createdAt: -1 })
        .limit(limit * 1)
        .skip((page - 1) * limit);

    const count = await Project.countDocuments(query);

    res.status(200).json(
        new ApiResponse(200, {
            projects,
            totalPages: Math.ceil(count / limit),
            currentPage: page,
            total: count
        }, 'Projects retrieved successfully')
    );
});

// @desc    Get single project
// @route   GET /api/projects/:id
// @access  Private
exports.getProject = asyncHandler(async (req, res, next) => {
    const project = await Project.findById(req.params.id)
        .populate('owner', 'name email avatar')
        .populate('members.user', 'name email avatar');

    if (!project) {
        return next(new ApiError(404, 'Project not found'));
    }

    // Check if user has access
    const hasAccess = project.owner._id.toString() === req.user.id ||
        project.members.some(m => m.user._id.toString() === req.user.id);

    if (!hasAccess) {
        return next(new ApiError(403, 'Not authorized to access this project'));
    }

    // Get task statistics
    const taskStats = await Task.aggregate([
        { $match: { project: project._id } },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 }
            }
        }
    ]);

    const stats = {
        total: 0,
        todo: 0,
        'in-progress': 0,
        review: 0,
        completed: 0
    };

    taskStats.forEach(stat => {
        stats[stat._id] = stat.count;
        stats.total += stat.count;
    });

    res.status(200).json(
        new ApiResponse(200, {
            project,
            taskStats: stats
        }, 'Project retrieved successfully')
    );
});

// @desc    Create project
// @route   POST /api/projects
// @access  Private
exports.createProject = asyncHandler(async (req, res, next) => {
    const projectData = {
        ...req.body,
        owner: req.user.id,
        members: [
            {
                user: req.user.id,
                role: 'owner'
            }
        ]
    };

    const project = await Project.create(projectData);

    await project.populate('owner', 'name email avatar');
    await project.populate('members.user', 'name email avatar');

    res.status(201).json(
        new ApiResponse(201, project, 'Project created successfully')
    );
});

// @desc    Update project
// @route   PUT /api/projects/:id
// @access  Private
exports.updateProject = asyncHandler(async (req, res, next) => {
    let project = await Project.findById(req.params.id);

    if (!project) {
        return next(new ApiError(404, 'Project not found'));
    }

    // Check if user is owner or admin
    const userMember = project.members.find(m => m.user.toString() === req.user.id);
    const isOwner = project.owner.toString() === req.user.id;
    const isAdmin = userMember && userMember.role === 'admin';

    if (!isOwner && !isAdmin) {
        return next(new ApiError(403, 'Not authorized to update this project'));
    }

    project = await Project.findByIdAndUpdate(
        req.params.id,
        req.body,
        {
            new: true,
            runValidators: true
        }
    )
        .populate('owner', 'name email avatar')
        .populate('members.user', 'name email avatar');

    res.status(200).json(
        new ApiResponse(200, project, 'Project updated successfully')
    );
});

// @desc    Delete project
// @route   DELETE /api/projects/:id
// @access  Private
exports.deleteProject = asyncHandler(async (req, res, next) => {
    const project = await Project.findById(req.params.id);

    if (!project) {
        return next(new ApiError(404, 'Project not found'));
    }

    // Only owner can delete
    if (project.owner.toString() !== req.user.id) {
        return next(new ApiError(403, 'Only project owner can delete the project'));
    }

    // Delete all tasks associated with project
    await Task.deleteMany({ project: project._id });

    await project.deleteOne();

    res.status(200).json(
        new ApiResponse(200, null, 'Project deleted successfully')
    );
});

// @desc    Add member to project
// @route   POST /api/projects/:id/members
// @access  Private
exports.addMember = asyncHandler(async (req, res, next) => {
    const { userId, role = 'member' } = req.body;

    const project = await Project.findById(req.params.id);

    if (!project) {
        return next(new ApiError(404, 'Project not found'));
    }

    // Check if user is owner or admin
    const userMember = project.members.find(m => m.user.toString() === req.user.id);
    const isOwner = project.owner.toString() === req.user.id;
    const isAdmin = userMember && userMember.role === 'admin';

    if (!isOwner && !isAdmin) {
        return next(new ApiError(403, 'Not authorized to add members'));
    }

    // Check if user is already a member
    const isMember = project.members.some(m => m.user.toString() === userId);
    if (isMember) {
        return next(new ApiError(400, 'User is already a member'));
    }

    project.members.push({
        user: userId,
        role: role
    });

    await project.save();
    await project.populate('members.user', 'name email avatar');

    res.status(200).json(
        new ApiResponse(200, project, 'Member added successfully')
    );
});

// @desc    Remove member from project
// @route   DELETE /api/projects/:id/members/:userId
// @access  Private
exports.removeMember = asyncHandler(async (req, res, next) => {
    const project = await Project.findById(req.params.id);

    if (!project) {
        return next(new ApiError(404, 'Project not found'));
    }

    // Only owner can remove members
    if (project.owner.toString() !== req.user.id) {
        return next(new ApiError(403, 'Only project owner can remove members'));
    }

    // Can't remove owner
    if (req.params.userId === project.owner.toString()) {
        return next(new ApiError(400, 'Cannot remove project owner'));
    }

    project.members = project.members.filter(
        m => m.user.toString() !== req.params.userId
    );

    await project.save();

    res.status(200).json(
        new ApiResponse(200, project, 'Member removed successfully')
    );
});