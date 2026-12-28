import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyCors, json } from './_lib/server.js';
import { handleMentorPayoutAccount, handleMentorWithdrawal } from './_lib/modules/mentorPayoutModule.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const url = new URL(req.url || '', 'http://localhost');
  const pathname = url.pathname.replace(/\/+$/, '');
  const action = req.query?.action;

  if (pathname.endsWith('/withdraw') || action === 'withdraw') {
    return handleMentorWithdrawal(req, res);
  }
  if (pathname.endsWith('/account') || action === 'account') {
    return handleMentorPayoutAccount(req, res);
  }

  return json(res, 404, { error: 'Mentor payout endpoint action not found' });
}
