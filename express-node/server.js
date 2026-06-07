const express = require("express");

const app = express();
app.disable("x-powered-by"); // security: don't leak framework/version
app.use(express.json());

app.get("/api/hello", (req, res) =>
  res.json({ message: "Hello, world!", method: req.method })
);

app.post("/api/calc", (req, res) => {
  const { number1, number2 } = req.body ?? {};
  if (!Number.isFinite(number1) || !Number.isFinite(number2)) {
    return res.status(400).json({ error: "number1 and number2 must be finite numbers" });
  }
  res.json({
    plus: number1 + number2,
    minus: number1 - number2,
    multiply: number1 * number2,
    divide: number2 !== 0 ? number1 / number2 : null,
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`express-node on ${PORT}`)); // bind 0.0.0.0 for container
