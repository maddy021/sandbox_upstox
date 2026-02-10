const authenticate = (req, res, next) => {
    const userToken = req.headers.authorization;
    if (!userToken) return res.status(401).json({ error: 'Unauthorized. Please login via OAuth' });
    req.accessToken = userToken.startsWith('Bearer ') ? userToken : `Bearer ${userToken}`;
  console.log("Middleware token", req.accessToken);
    next();
  };
  
    module.exports = { authenticate };