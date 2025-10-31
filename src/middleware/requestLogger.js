// src/middleware/requestLogger.js
const logger = require('../config/logger');
const { v4: uuidv4 } = require('uuid');

const requestLogger = (req, res, next) => {
    // Generate unique request ID
    req.id = uuidv4();
    
    // Start time
    const startTime = Date.now();
    
    // Log request
    logger.info({
        request: {
            id: req.id,
            method: req.method,
            url: req.originalUrl,
            ip: req.ip,
            userAgent: req.get('user-agent'),
            userId: req.user?.id
        }
    });
    
    // Log response
    const originalSend = res.send;
    res.send = function(data) {
        res.send = originalSend;
        
        const responseTime = Date.now() - startTime;
        
        logger.info({
            response: {
                id: req.id,
                statusCode: res.statusCode,
                responseTime: `${responseTime}ms`,
                contentLength: res.get('content-length')
            }
        });
        
        return res.send(data);
    };
    
    next();
};

// Socket.IO request logger
const socketRequestLogger = (socket, next) => {
    const requestId = uuidv4();
    socket.requestId = requestId;
    
    logger.info({
        socketConnection: {
            id: requestId,
            socketId: socket.id,
            userId: socket.userId,
            ip: socket.handshake.address,
            userAgent: socket.handshake.headers['user-agent']
        }
    });
    
    // Log all events
    const onevent = socket.onevent;
    socket.onevent = function(packet) {
        const args = packet.data || [];
        const eventName = args[0];
        
        logger.debug({
            socketEvent: {
                requestId,
                socketId: socket.id,
                userId: socket.userId,
                event: eventName,
                timestamp: new Date().toISOString()
            }
        });
        
        onevent.call(this, packet);
    };
    
    next();
};

module.exports = {
    requestLogger,
    socketRequestLogger
};

