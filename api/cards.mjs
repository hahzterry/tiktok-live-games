// Vercel Web Standard handler. Raw body is preserved for Stripe signature verification.
import { makeHandler } from '../server/card-commerce.mjs';
export default {fetch:makeHandler()};
