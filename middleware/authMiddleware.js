const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    if (!req.steps) req.steps = [];

    const authHeader = req.headers['authorization'];
    req.steps.push('Checking token in request');

    if (!authHeader) {
        req.steps.push('No token found => Access denied');
        return res.status(401).json({ success: false, steps: req.steps, message: 'Authorization required' });
    }

    const token = authHeader.split(' ')[1];

    try {
        req.steps.push('Verifying token');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.steps.push('Token valid => Access granted');
        req.userContext = decoded;
        next();
    } catch (err) {
        req.steps.push('Token verification failed => Access denied');
        return res.status(403).json({ success: false, steps: req.steps, message: 'Invalid or expired token' });
    }
};

module.exports = authMiddleware;
