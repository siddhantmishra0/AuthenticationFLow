const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME = 30 * 1000; // 30 seconds

router.post('/register', async (req, res) => {
    let steps = [];
    try {
        const { email, password } = req.body;
        steps.push('Received user input');

        steps.push('Validating input');
        if (!email || !password) {
            steps.push('Validation failed: missing fields');
            return res.status(400).json({ success: false, steps, message: 'Missing fields' });
        }
        
        const suspiciousPattern = /['"=\\]/;
        if (suspiciousPattern.test(email) || suspiciousPattern.test(password)) {
            steps.push('Suspicious input detected');
            steps.push('Sanitizing input / rejecting request');
            return res.status(400).json({ success: false, steps, message: 'Suspicious input' });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            steps.push('User already exists');
            return res.status(400).json({ success: false, steps, message: 'User already exists' });
        }

        steps.push('Hashing password using bcrypt');
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        steps.push(`Generated hash: ${hashedPassword.substring(0, 15)}...`);

        steps.push('Storing user in MongoDB');
        const newUser = new User({ email, password: hashedPassword });
        await newUser.save();

        steps.push('User successfully registered');
        return res.status(201).json({ success: true, steps, message: 'Registration successful' });
        
    } catch (err) {
        steps.push('Server error during registration');
        return res.status(500).json({ success: false, steps, message: 'Server error' });
    }
});

router.post('/login', async (req, res) => {
    let steps = [];
    try {
        const { email, password } = req.body;
        steps.push('Received user input');

        const suspiciousPattern = /['"=\\]/;
        if (suspiciousPattern.test(email) || suspiciousPattern.test(password)) {
            steps.push('Suspicious input detected');
            steps.push('Sanitizing input / rejecting request');
            return res.status(400).json({ success: false, steps, message: 'Suspicious input' });
        }

        steps.push('Fetching user from database');
        const user = await User.findOne({ email });
        
        if (!user) {
            steps.push('User not found');
            steps.push('Authentication failed');
            return res.status(401).json({ success: false, steps, message: 'Invalid credentials' });
        }

        if (user.lockUntil && user.lockUntil > Date.now()) {
            steps.push('Account temporarily locked');
            return res.status(401).json({ success: false, steps, message: 'Account is locked. Try again later.' });
        }

        steps.push('Comparing password using bcrypt.compare()');
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            steps.push('Authentication failed');
            user.loginAttempts += 1;
            
            if (user.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
                user.lockUntil = Date.now() + LOCK_TIME;
                steps.push('Failed attempts: ' + user.loginAttempts + '/' + MAX_LOGIN_ATTEMPTS);
                steps.push('Account temporarily locked');
            } else {
                steps.push('Failed attempts: ' + user.loginAttempts + '/' + MAX_LOGIN_ATTEMPTS);
            }
            
            await user.save();
            return res.status(401).json({ success: false, steps, message: 'Invalid credentials', lockUntil: user.lockUntil });
        }

        user.loginAttempts = 0;
        user.lockUntil = undefined;
        await user.save();
        
        steps.push('Authentication successful');
        steps.push('Generating JWT token');
        const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '1h' });
        steps.push(`Token: ${token.substring(0, 15)}...`);
        steps.push('Sending token to client');

        return res.json({ success: true, steps, token, message: 'Login successful' });
    } catch (err) {
        steps.push('Server error during login');
        return res.status(500).json({ success: false, steps, message: 'Server error' });
    }
});

router.get('/dashboard', authMiddleware, (req, res) => {
    res.json({ success: true, steps: req.steps, message: 'Welcome to the secure dashboard!' });
});

module.exports = router;
