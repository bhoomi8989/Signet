import { NextFunction, Request, Response } from 'express';

function sanitizeString(value: string): string {
  return value.replace(/\0/g, '').trim();
}

export function sanitizeValue(input: unknown): unknown {
  if (typeof input === 'string') {
    return sanitizeString(input);
  }
  if (Array.isArray(input)) {
    return input.map(sanitizeValue);
  }
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      // Block MongoDB operator injection ($gt, $ne, etc.) and dotted keys
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  return input;
}

export function sanitizeRequest(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = sanitizeValue(req.query) as Record<string, unknown>;
    for (const k of Object.keys(req.query)) {
      if (!(k in sanitizedQuery)) {
        delete req.query[k];
      } else {
        (req.query as Record<string, unknown>)[k] = sanitizedQuery[k];
      }
    }
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params) as Record<string, string>;
  }
  next();
}
