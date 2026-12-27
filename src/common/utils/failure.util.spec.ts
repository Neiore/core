import { ForbiddenException, InternalServerErrorException, Logger } from '@nestjs/common';
import { describeError, failClosed, redact } from './failure.util';

describe('redact', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.c2lnbmF0dXJl';
  it('removes JWTs, bearer values and credential pairs', () => {
    const text = `token ${jwt} Authorization: Bearer abcdef123456 password=hunter2 {"refresh_token":"r-abc-123"} api_key: k-999`;
    const out = redact(text);
    expect(out).not.toMatch(/eyJhbGci|abcdef123456|hunter2|r-abc-123|k-999/);
  });
  it('removes PEM private keys', () => {
    const pem = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADAN\n-----END PRIVATE KEY-----';
    expect(redact(`key ${pem} end`)).toBe('key [redacted-key] end');
  });
  it('keeps ordinary text', () => {
    expect(redact('connect ECONNREFUSED 10.0.0.9:5432')).toBe('connect ECONNREFUSED 10.0.0.9:5432');
  });
  it('describeError handles non-Error values', () => {
    expect(describeError('password=abc12345')).not.toMatch(/abc12345/);
    expect(describeError(new TypeError('boom'))).toBe('TypeError: boom');
  });
});

describe('failClosed', () => {
  const logger = new Logger('test');
  beforeEach(() => jest.spyOn(logger, 'error').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('rethrows HttpExceptions unchanged and does not log them', () => {
    const e = new ForbiddenException('no');
    expect(() => failClosed(logger, 'x', e)).toThrow(e);
    expect(logger.error).not.toHaveBeenCalled();
  });
  it('turns anything else into a generic 500 and logs it redacted', () => {
    expect(() => failClosed(logger, 'where', new Error('db password=hunter2'))).toThrow(
      InternalServerErrorException,
    );
    const logged = (logger.error as jest.Mock).mock.calls.flat().join(' ');
    expect(logged).toContain('where failed');
    expect(logged).not.toContain('hunter2');
  });
  it('handles thrown non-errors', () => {
    expect(() => failClosed(logger, 'x', 'string failure')).toThrow(InternalServerErrorException);
    expect(() => failClosed(logger, 'x', undefined)).toThrow(InternalServerErrorException);
  });
});
