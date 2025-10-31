// src/middleware/errorHandler.js
const logger = require('../config/logger');

class AppError extends Error {
    constructor(message, statusCode = 500, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
        
        Error.captureStackTrace(this, this.constructor);
    }
}

const errorHandler = (err, req, res, next) => {
    let error = { ...err };
    error.message = err.message;

    // Log error
    logger.error({
        error: {
            message: err.message,
            stack: err.stack,
            statusCode: err.statusCode,
            url: req.originalUrl,
            method: req.method,
            ip: req.ip,
            userId: req.user?.id
        }
    });

    // Mongoose bad ObjectId
    if (err.name === 'CastError') {
        const message = 'Resource not found';
        error = new AppError(message, 404);
    }

    // Mongoose duplicate key
    if (err.code === 11000) {
        const message = 'Duplicate field value entered';
        error = new AppError(message, 400);
    }

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const message = Object.values(err.errors).map(val => val.message).join(', ');
        error = new AppError(message, 400);
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        const message = 'Invalid token';
        error = new AppError(message, 401);
    }

    if (err.name === 'TokenExpiredError') {
        const message = 'Token expired';
        error = new AppError(message, 401);
    }

    // Send error response
    res.status(error.statusCode || 500).json({
        success: false,
        error: {
            message: error.message || 'Server Error',
            status: error.status || 'error',
            ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
        }
    });
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
    logger.error(`Unhandled Rejection: ${err.message}`);
    // Close server & exit process
    process.exit(1);
});

process.on('uncaughtException', (err) => {
    logger.error(`Uncaught Exception: ${err.message}`);
    // Close server & exit process
    process.exit(1);
});

// Socket.IO error handler
const socketErrorHandler = (socket) => {
    return (error) => {
        logger.error({
            socketError: {
                message: error.message,
                userId: socket.userId,
                socketId: socket.id,
                stack: error.stack
            }
        });

        // Send error to client
        socket.emit('error', {
            message: error.message || 'An error occurred',
            code: error.code || 'UNKNOWN_ERROR',
            timestamp: new Date().toISOString()
        });
    };
};

// Async error handler wrapper for Express routes
const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

// Validation error formatter
const formatValidationError = (error) => {
    const errors = error.details.reduce((acc, current) => {
        acc[current.path.join('.')] = current.message;
        return acc;
    }, {});

    return new AppError(
        'Validation failed',
        400,
        true,
        errors
    );
};

// Socket validation error handler
const handleSocketValidationError = (socket, error) => {
    socket.emit('validation_error', {
        message: 'Validation failed',
        errors: error.details.map(detail => ({
            field: detail.path.join('.'),
            message: detail.message
        })),
        timestamp: new Date().toISOString()
    });
};

module.exports = {
    AppError,
    errorHandler,
    socketErrorHandler,
    asyncHandler,
    formatValidationError,
    handleSocketValidationError
};

