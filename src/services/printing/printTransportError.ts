export class PrintTransportError extends Error {
  code: string;
  causeCode?: string;

  constructor(code: string, message: string, causeCode?: string) {
    super(message);
    this.code = code;
    this.causeCode = causeCode;
    this.name = 'PrintTransportError';
  }
}
