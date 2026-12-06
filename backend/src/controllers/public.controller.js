'use strict';
const marketService = require('../services/market.service');
const chatbotService = require('../services/chatbot.service');
const seoService = require('../services/seo.service');
const db = require('../config/database');
const { toInt } = require('../utils/http');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.health = async (req, res) => {
  let database = 'ok';
  try {
    await db.query('SELECT 1 AS ok');
  } catch (err) {
    database = 'error';
  }
  res.status(database === 'ok' ? 200 : 503).json({ success: database === 'ok', data: { status: 'running', database, time: new Date().toISOString() } });
};

exports.marketStats = async (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  ok(res, await marketService.stats());
};

exports.marketEstimate = async (req, res) => ok(res, await marketService.estimate({ modelId: toInt(req.query.modelId), year: toInt(req.query.year) }));

exports.chatbot = async (req, res) => ok(res, await chatbotService.answer(req.valid.body.message, req.user));

exports.sitemap = async (req, res) => {
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(await seoService.sitemap());
};

exports.carPage = async (req, res, next) => {
  const match = /-(\d+)$/.exec(req.params.slugId || '') || /^(\d+)$/.exec(req.params.slugId || '');
  const id = match ? toInt(match[1]) : null;
  if (!id) return next();
  const page = await seoService.carPage(id);
  if (page.status !== 200) return next();
  return res.type('html').send(page.html);
};
