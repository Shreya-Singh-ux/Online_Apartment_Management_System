import app from "./app.js";

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`SmartStay API running on http://localhost:${port}`));
