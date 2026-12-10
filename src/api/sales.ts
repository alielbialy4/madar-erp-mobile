import { posAPI } from './pos';

export const salesAPI = {
  getAll: posAPI.getSales,
  soldItems: posAPI.soldItems,
  getById: posAPI.getSale,
  timeline: posAPI.timeline,
  create: posAPI.createSale,
  settlePending: posAPI.settlePendingSale,
  refund: posAPI.refundSale,
  partialRefund: posAPI.partialRefund,
  previewPartialRefund: posAPI.previewPartialRefund,
  print: posAPI.printSale,
  holdCart: posAPI.holdCart,
  getHoldCarts: posAPI.getHoldCarts,
  restoreCart: posAPI.restoreCart,
  deleteHoldCart: posAPI.deleteHoldCart,
};
