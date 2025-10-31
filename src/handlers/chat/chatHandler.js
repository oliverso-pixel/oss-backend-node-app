// src/handlers/chat/chatHandler.js
const logger = require('../../config/logger');
const redisClient = require('../../config/redis');
const messageValidator = require('../../utils/validators');
const { v4: uuidv4 } = require('uuid');

module.exports = (io, socket) => {
    // 加入聊天室
    socket.on('chat:join', async (data) => {
        try {
            const { roomId } = data;
            
            // 驗證用戶是否有權限加入
            // TODO: 調用 FastAPI 檢查權限
            
            socket.join(`room:${roomId}`);
            
            // 儲存到 Redis
            await redisClient.sAdd(`room:${roomId}:members`, socket.userId);
            
            // 通知其他成員
            socket.to(`room:${roomId}`).emit('chat:user_joined', {
                roomId,
                userId: socket.userId,
                username: socket.user.username,
                timestamp: new Date().toISOString()
            });

            logger.info(`User ${socket.userId} joined room ${roomId}`);
        } catch (error) {
            logger.error('Error joining room:', error);
            socket.emit('error', { message: 'Failed to join room' });
        }
    });

    // 發送消息
    socket.on('chat:message', async (data) => {
        try {
            const { roomId, message, type = 'text' } = data;
            
            // 驗證消息
            const validation = messageValidator.validateChatMessage(data);
            if (validation.error) {
                return socket.emit('error', { 
                    message: validation.error.details[0].message 
                });
            }

            const messageData = {
                id: uuidv4(),
                roomId,
                userId: socket.userId,
                username: socket.user.username,
                message,
                type,
                timestamp: new Date().toISOString(),
                status: 'sent'
            };

            // 儲存到 Redis（最近的消息）
            const messageKey = `room:${roomId}:messages`;
            await redisClient.lPush(messageKey, JSON.stringify(messageData));
            await redisClient.lTrim(messageKey, 0, 99); // 保留最近100條

            // 發送給房間內所有人（包括發送者）
            io.to(`room:${roomId}`).emit('chat:message', messageData);

            logger.debug(`Message sent in room ${roomId} by user ${socket.userId}`);
        } catch (error) {
            logger.error('Error sending message:', error);
            socket.emit('error', { message: 'Failed to send message' });
        }
    });

    // 輸入狀態
    socket.on('chat:typing', async (data) => {
        const { roomId, isTyping } = data;
        
        socket.to(`room:${roomId}`).emit('chat:typing', {
            roomId,
            userId: socket.userId,
            username: socket.user.username,
            isTyping
        });
    });

    // 離開聊天室
    socket.on('chat:leave', async (data) => {
        try {
            const { roomId } = data;
            
            socket.leave(`room:${roomId}`);
            await redisClient.sRem(`room:${roomId}:members`, socket.userId);
            
            socket.to(`room:${roomId}`).emit('chat:user_left', {
                roomId,
                userId: socket.userId,
                username: socket.user.username,
                timestamp: new Date().toISOString()
            });

            logger.info(`User ${socket.userId} left room ${roomId}`);
        } catch (error) {
            logger.error('Error leaving room:', error);
        }
    });

    // 獲取聊天室歷史消息
    socket.on('chat:history', async (data) => {
        try {
            const { roomId, limit = 50, offset = 0 } = data;
            
            const messages = await redisClient.lRange(
                `room:${roomId}:messages`, 
                offset, 
                offset + limit - 1
            );
            
            const parsedMessages = messages.map(msg => JSON.parse(msg));
            
            socket.emit('chat:history', {
                roomId,
                messages: parsedMessages,
                hasMore: messages.length === limit
            });
        } catch (error) {
            logger.error('Error fetching history:', error);
            socket.emit('error', { message: 'Failed to fetch history' });
        }
    });
};

