// src/config/redis.js
const redis = require('redis');
const logger = require('./logger');

const redisClient = redis.createClient({
    socket: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || 6379)
    },
    password: process.env.REDIS_PASSWORD || undefined,
    database: parseInt(process.env.REDIS_DB || 1)
});

redisClient.on('error', (err) => {
    logger.error('Redis Client Error', err);
});

redisClient.on('connect', () => {
    logger.info('Redis Client Connected');
});

// Connect to Redis
(async () => {
    await redisClient.connect();
})();

module.exports = redisClient;

