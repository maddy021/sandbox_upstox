const express = require('express');
const app = express();
require('dotenv').config();
const port = 3002;
const upstoxRoutes = require('./routes/routes');
const growwroutes = require("./routes/groww/routes");

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', async(req, res) => {
    res.status(200).json({
        message:"upstox trade is running..."
    })
});

app.use("", upstoxRoutes);
app.use("", growwroutes);

app.listen(port, ()=>{
    console.log("server is listening at prot 3002");
})