const Task = require('../models/Task.model');
const Project = require('../models/Project.model');
const Comment = require('../models/Comment.model');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const cloudinary = require('../config/cloudinary');

// @desc    Get all tasks
// @route   GET /api/tasks
// @access  Private
exports.getTasks = asyncHandler(async (req, res, next) => {
    const {
        project,
        status,
        priority,
        assignedTo,
        search,
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        order = 'desc'
    } = req.query;

    // Build query
    const query = {};

    if (project) {
        // Verify user has access to project
        const projectDoc = await Project.findById(project);
        if (!projectDoc) {
            return next(new ApiError(404, 'Project not found'));
        }

        const hasAccess = projectDoc.owner.toString() === req.user.id ||
            projectDoc.members.some(m => m.user.toString() === req.user.id);

        if (!hasAccess) {
            return next(new ApiError(403, 'Not authorized to access this project'));
        }

        query.project = project;
    } else {
        // Get all projects user has access to
        const userProjects = await Project.find({
            $or: [
                { owner: req.user.id },
                { 'members.user': req.user.id }
            ]
        }).select('_id');

        query.project = { $in: userProjects.map(p => p._id) };
    }

    if (status) {
        query.status = status;
    }

    if (priority) {
        query.priority = priority;
    }

    if (assignedTo) {
        query.assignedTo = assignedTo;
    }

    if (search) {
        query.$or = [
            { title: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } }
        ];
    }

    // Execute query with pagination
    const sortOrder = order === 'desc' ? -1 : 1;
    const tasks = await Task.find(query)
        .populate('project', 'name color')
        .populate('assignedTo', 'name email avatar')
        .populate('createdBy', 'name email avatar')
        .sort({ [sortBy]: sortOrder })
        .limit(limit * 1)
        .skip((page - 1) * limit);

    const count = await Task.countDocuments(query);

    res.status(200).json(
        new ApiResponse(200, {
            tasks,
            totalPages: Math.ceil(count / limit),
            currentPage: page,
            total: count
        }, 'Tasks retrieved successfully')
    );
});

// @desc    Get single task
// @route   GET /api/tasks/:id
// @access  Private
exports.getTask = asyncHandler(async (req, res, next) => {
    const task = await Task.findById(req.params.id)
        .populate('project', 'name color')
        .populate('assignedTo', 'name email avatar')
        .populate('createdBy', 'name email avatar')
        .populate({
            path: 'comments',
            populate: { path: 'user', select: 'name email avatar' },
            options: { sort: { createdAt: -1 } }
        });

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    // Check if user has access
    const project = await Project.findById(task.project._id);
    const hasAccess = project.owner.toString() === req.user.id ||
        project.members.some(m => m.user.toString() === req.user.id);

    if (!hasAccess) {
        return next(new ApiError(403, 'Not authorized to access this task'));
    }

    res.status(200).json(
        new ApiResponse(200, task, 'Task retrieved successfully')
    );
});

// @desc    Create task
// @route   POST /api/tasks
// @access  Private
exports.createTask = asyncHandler(async (req, res, next) => {
    // Verify user has access to project
    const project = await Project.findById(req.body.project);

    if (!project) {
        return next(new ApiError(404, 'Project not found'));
    }

    const hasAccess = project.owner.toString() === req.user.id ||
        project.members.some(m => m.user.toString() === req.user.id);

    if (!hasAccess) {
        return next(new ApiError(403, 'Not authorized to create task in this project'));
    }

    const taskData = {
        ...req.body,
        createdBy: req.user.id
    };

    const task = await Task.create(taskData);

    await task.populate('project', 'name color');
    await task.populate('assignedTo', 'name email avatar');
    await task.populate('createdBy', 'name email avatar');

    res.status(201).json(
        new ApiResponse(201, task, 'Task created successfully')
    );
});

// @desc    Update task
// @route   PUT /api/tasks/:id
// @access  Private
exports.updateTask = asyncHandler(async (req, res, next) => {
    let task = await Task.findById(req.params.id);

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    // Check if user has access
    const project = await Project.findById(task.project);
    const hasAccess = project.owner.toString() === req.user.id ||
        project.members.some(m => m.user.toString() === req.user.id);

    if (!hasAccess) {
        return next(new ApiError(403, 'Not authorized to update this task'));
    }

    task = await Task.findByIdAndUpdate(
        req.params.id,
        req.body,
        {
            new: true,
            runValidators: true
        }
    )
        .populate('project', 'name color')
        .populate('assignedTo', 'name email avatar')
        .populate('createdBy', 'name email avatar');

    res.status(200).json(
        new ApiResponse(200, task, 'Task updated successfully')
    );
});

// @desc    Delete task
// @route   DELETE /api/tasks/:id
// @access  Private
exports.deleteTask = asyncHandler(async (req, res, next) => {
    const task = await Task.findById(req.params.id);

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    // Check if user is project owner or task creator
    const project = await Project.findById(task.project);
    const isOwner = project.owner.toString() === req.user.id;
    const isCreator = task.createdBy.toString() === req.user.id;

    if (!isOwner && !isCreator) {
        return next(new ApiError(403, 'Not authorized to delete this task'));
    }

    // Delete all comments
    await Comment.deleteMany({ task: task._id });

    await task.deleteOne();

    res.status(200).json(
        new ApiResponse(200, null, 'Task deleted successfully')
    );
});

// @desc    Add comment to task
// @route   POST /api/tasks/:id/comments
// @access  Private
exports.addComment = asyncHandler(async (req, res, next) => {
    const task = await Task.findById(req.params.id);

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    // Check if user has access
    const project = await Project.findById(task.project);
    const hasAccess = project.owner.toString() === req.user.id ||
        project.members.some(m => m.user.toString() === req.user.id);

    if (!hasAccess) {
        return next(new ApiError(403, 'Not authorized to comment on this task'));
    }

    const comment = await Comment.create({
        task: task._id,
        user: req.user.id,
        content: req.body.content,
        mentions: req.body.mentions || []
    });

    await comment.populate('user', 'name email avatar');

    res.status(201).json(
        new ApiResponse(201, comment, 'Comment added successfully')
    );
});

// @desc    Upload attachment
// @route   POST /api/tasks/:id/attachments
// @access  Private
exports.uploadAttachment = asyncHandler(async (req, res, next) => {
    const task = await Task.findById(req.params.id);

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    if (!req.file) {
        return next(new ApiError(400, 'Please upload a file'));
    }

    // Upload to cloudinary
    const result = await new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder: 'task-attachments',
                resource_type: 'auto'
            },
            (error, result) => {
                if (error) reject(error);
                else resolve(result);
            }
        );

        uploadStream.end(req.file.buffer);
    });

    task.attachments.push({
        filename: req.file.originalname,
        url: result.secure_url
    });

    await task.save();

    res.status(200).json(
        new ApiResponse(200, task, 'Attachment uploaded successfully')
    );
});

// @desc    Add subtask
// @route   POST /api/tasks/:id/subtasks
// @access  Private
exports.addSubtask = asyncHandler(async (req, res, next) => {
    const task = await Task.findById(req.params.id);

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    task.subtasks.push({
        title: req.body.title,
        completed: false
    });

    await task.save();

    res.status(200).json(
        new ApiResponse(200, task, 'Subtask added successfully')
    );
});

// @desc    Toggle subtask completion
// @route   PUT /api/tasks/:id/subtasks/:subtaskId
// @access  Private
exports.toggleSubtask = asyncHandler(async (req, res, next) => {
    const task = await Task.findById(req.params.id);

    if (!task) {
        return next(new ApiError(404, 'Task not found'));
    }

    const subtask = task.subtasks.id(req.params.subtaskId);

    if (!subtask) {
        return next(new ApiError(404, 'Subtask not found'));
    }

    subtask.completed = !subtask.completed;
    await task.save();

    res.status(200).json(
        new ApiResponse(200, task, 'Subtask updated successfully')
    );
});