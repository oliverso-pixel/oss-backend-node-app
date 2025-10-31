// src/handlers/notification/notificationHandler.js
const logger = require('../../config/logger');
const redisClient = require('../../config/redis');
const { v4: uuidv4 } = require('uuid');

module.exports = (io, socket) => {
    // 訂閱通知
    socket.on('notification:subscribe', async (data) => {
        try {
            const { channels = ['general'] } = data;
            
            channels.forEach(channel => {
                socket.join(`notification:${channel}`);
            });
            
            // 發送未讀通知
            await sendUnreadNotifications(socket);
            
            logger.info(`User ${socket.userId} subscribed to notifications`);
        } catch (error) {
            logger.error('Error subscribing to notifications:', error);
        }
    });

    // 標記通知為已讀
    socket.on('notification:read', async (data) => {
        try {
            const { notificationIds } = data;
            
            if (Array.isArray(notificationIds)) {
                for (const id of notificationIds) {
                    await redisClient.hDel(
                        `user:${socket.userId}:notifications:unread`, 
                        id
                    );
                }
            }
            
            socket.emit('notification:read_success', { notificationIds });
        } catch (error) {
            logger.error('Error marking notifications as read:', error);
        }
    });

    // 發送通知（從後端調用）
    socket.on('notification:send', async (data) => {
        try {
            // 這個事件通常由後端服務觸發
            const { targetUserId, notification } = data;
            
            const notificationData = {
                id: uuidv4(),
                ...notification,
                timestamp: new Date().toISOString(),
                read: false
            };
            
            // 儲存到未讀通知
            await redisClient.hSet(
                `user:${targetUserId}:notifications:unread`,
                notificationData.id,
                JSON.stringify(notificationData)
            );
            
            // 發送給特定用戶
            io.to(`user:${targetUserId}`).emit('notification:new', notificationData);
            
            logger.debug(`Notification sent to user ${targetUserId}`);
        } catch (error) {
            logger.error('Error sending notification:', error);
        }
    });
};

async function sendUnreadNotifications(socket) {
    try {
        const unreadNotifications = await redisClient.hGetAll(
            `user:${socket.userId}:notifications:unread`
        );
        
        const notifications = Object.values(unreadNotifications)
            .map(n => JSON.parse(n))
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        if (notifications.length > 0) {
            socket.emit('notification:unread', { notifications });
        }
    } catch (error) {
        logger.error('Error sending unread notifications:', error);
    }
}

