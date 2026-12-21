import { describe, expect, it } from 'vitest';
import { SystemController } from './system.controller.js';

describe('SystemController', () => {
  it('reports liveness', () => {
    expect(new SystemController().live()).toEqual({ status: 'ok' });
  });
});
