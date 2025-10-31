// src/middleware/authMiddleware.js
const jwt = require('jsonwebtoken');
const axios = require('axios');
const logger = require('../config/logger');
const redisClient = require('../config/redis');

class AuthMiddleware {
    constructor() {
        this.jwtSecret = process.env.JWT_SECRET_KEY;
        this.jwtAlgorithm = process.env.JWT_ALGORITHM || 'HS256';
        this.fastapiUrl = process.env.FASTAPI_INTERNAL_URL || process.env.FASTAPI_URL;
    }

    async verifyToken(token) {
        try {
            // 驗證 JWT
            const decoded = jwt.verify(token, this.jwtSecret, {
                algorithms: [this.jwtAlgorithm]
            });

            // 檢查是否在黑名單中
            const isBlacklisted = await this.checkBlacklist(decoded.jti);
            if (isBlacklisted) {
                throw new Error('Token is blacklisted');
            }

            // 從 FastAPI 獲取用戶信息
            const user = await this.fetchUserFromFastAPI(token);
            
            return {
                valid: true,
                user,
                decoded
            };
        } catch (error) {
            logger.error('Token verification failed:', error);
            return {
                valid: false,
                error: error.message
            };
        }
    }

    async checkBlacklist(jti) {
        try {
            const key = `token:blacklist:${jti}`;
            const exists = await redisClient.exists(key);
            return exists === 1;
        } catch (error) {
            logger.error('Error checking blacklist:', error);
            return false;
        }
    }

    async fetchUserFromFastAPI(token) {
        try {
            const response = await axios.get(`${this.fastapiUrl}/api/v1/users/me`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            return response.data;
        } catch (error) {
            logger.error('Failed to fetch user from FastAPI:', error);
            throw new Error('Failed to authenticate user');
        }
    }

    socketAuth() {
        return async (socket, next) => {
            try {
                const token = socket.handshake.auth.token || 
                           socket.handshake.headers.authorization?.replace('Bearer ', '');

                if (!token) {
                    return next(new Error('No token provided'));
                }

                const result = await this.verifyToken(token);
                
                if (!result.valid) {
                    return next(new Error(result.error || 'Invalid token'));
                }

                // 附加用戶信息到 socket
                socket.userId = result.user.id;
                socket.user = result.user;
                socket.token = token;
                socket.jti = result.decoded.jti;

                next();
            } catch (error) {
                logger.error('Socket authentication error:', error);
                next(new Error('Authentication failed'));
            }
        };
    }
}

module.exports = new AuthMiddleware();

