// src/handlers/socketHandler.js
const logger = require('../config/logger');
const authMiddleware = require('../middleware/authMiddleware');
const chatHandler = require('./chat/chatHandler');
const notificationHandler = require('./notification/notificationHandler');
const redisClient = require('../config/redis');

module.exports = (io) => {
    // 認證中介軟體
    io.use(authMiddleware.socketAuth());

    io.on('connection', async (socket) => {
        logger.info(`User ${socket.userId} connected`);

        // 將用戶加入個人房間
        socket.join(`user:${socket.userId}`);

        // 儲存連接信息到 Redis
        await redisClient.hSet('online_users', socket.userId, JSON.stringify({
            socketId: socket.id,
            connectedAt: new Date().toISOString(),
            user: {
                id: socket.user.id,
                username: socket.user.username,
                email: socket.user.email
            }
        }));

        // 廣播用戶上線
        socket.broadcast.emit('user:online', {
            userId: socket.userId,
            username: socket.user.username
        });

        // 初始化處理器
        chatHandler(io, socket);
        notificationHandler(io, socket);

        // 處理斷線
        socket.on('disconnect', async () => {
            logger.info(`User ${socket.userId} disconnected`);

            // 從 Redis 移除
            await redisClient.hDel('online_users', socket.userId);

            // 廣播用戶離線
            socket.broadcast.emit('user:offline', {
                userId: socket.userId,
                username: socket.user.username
            });
        });

        // 錯誤處理
        socket.on('error', (error) => {
            logger.error(`Socket error for user ${socket.userId}:`, error);
        });
    });
};

