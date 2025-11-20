const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Puppeteer function to fetch gamepasses
async function fetchGamepasses(placeId) {
    const url = `https://www.roblox.com/games/${placeId}`;
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage();

    let gamepassesData = null;
    page.on('response', async (response) => {
        const url = response.url();
        if (url.includes('apis.roblox.com/game-passes/v1/universes') && url.includes('game-passes')) {
            try {
                const json = await response.json();
                gamepassesData = json.data || [];
            } catch {}
        }
    });

    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForTimeout(3000);
    await browser.close();

    return (gamepassesData || []).map(gp => ({
        id: gp.id,
        name: gp.name,
        price: gp.priceInRobux,
        description: gp.description
    }));
}

// API endpoint
app.get('/gamepasses/:placeId', async (req, res) => {
    const placeId = parseInt(req.params.placeId);
    if (!placeId) return res.status(400).json({ error: 'Invalid placeId' });

    try {
        const gamepasses = await fetchGamepasses(placeId);
        res.json({ gamepasses });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch gamepasses' });
    }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
