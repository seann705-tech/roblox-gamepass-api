const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// Simple in-memory cache to reduce Puppeteer launches
const cache = new Map();
const CACHE_DURATION = 60 * 1000; // 1 minute

// Puppeteer function to fetch gamepasses
async function fetchGamepasses(placeId) {
    // Check cache
    const now = Date.now();
    if (cache.has(placeId)) {
        const { timestamp, data } = cache.get(placeId);
        if (now - timestamp < CACHE_DURATION) return data;
    }

    const url = `https://www.roblox.com/games/${placeId}`;
    console.log("Fetching gamepasses for placeId:", placeId);

    const browser = await puppeteer.launch({
        headless: 'new', // more stable headless mode
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        defaultViewport: { width: 1280, height: 800 },
        timeout: 0 // disable Puppeteer timeout
    });

    const page = await browser.newPage();

    let gamepassesData = null;
    page.on('response', async (response) => {
        const rUrl = response.url();
        if (rUrl.includes('apis.roblox.com/game-passes/v1/universes') && rUrl.includes('game-passes')) {
            try {
                const json = await response.json();
                gamepassesData = json.data || [];
            } catch {}
        }
    });

    try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
        await page.waitForTimeout(3000); // give API requests time to finish
    } catch (err) {
        console.error("Error loading page:", err);
    }

    await browser.close();

    const processed = (gamepassesData || []).map(gp => ({
        id: gp.id,
        name: gp.name,
        price: gp.priceInRobux,
        description: gp.description
    }));

    // Store in cache
    cache.set(placeId, { timestamp: Date.now(), data: processed });

    return processed;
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
