// Calculate GST from amount
function calculateGST(amount, taxRate, taxType = "GST") {
  let tax = (amount * taxRate) / 100;
  let total = amount + tax;
  return {
    taxType,
    taxRate,
    taxAmount: tax,
    totalAmount: total,
  };
}

// Example usage
// calculateGST(1000, 18) => { taxType: 'GST', taxRate: 18, taxAmount: 180, totalAmount: 1180 }

module.exports = { calculateGST };
