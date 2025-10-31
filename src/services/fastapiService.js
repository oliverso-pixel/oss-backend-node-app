// src/services/fastapiService.js
const axios = require('axios');
const logger = require('../config/logger');

class FastAPIService {
    constructor() {
        this.baseURL = process.env.FASTAPI_INTERNAL_URL || process.env.FASTAPI_URL;
        this.client = axios.create({
            baseURL: this.baseURL,
            timeout: 5000,
            headers: {
                'Content-Type': 'application/json'
            }
        });
    }

    async verifyUser(token) {
        try {
            const response = await this.client.get('/api/v1/users/me', {
                headers: { Authorization: `Bearer ${token}` }
            });
            return response.data;
        } catch (error) {
            logger.error('Failed to verify user:', error);
            throw error;
        }
    }

    async checkPermission(token, resource, action) {
        try {
            const response = await this.client.post('/api/v1/auth/check-permission', {
                resource,
                action
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            return response.data.allowed;
        } catch (error) {
            logger.error('Failed to check permission:', error);
            return false;
        }
    }

    async logActivity(token, activity) {
        try {
            await this.client.post('/api/v1/activities', activity, {
                headers: { Authorization: `Bearer ${token}` }
            });
        } catch (error) {
            logger.error('Failed to log activity:', error);
        }
    }
}

module.exports = new FastAPIService();

