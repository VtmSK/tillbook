import React from 'react';
import { Box } from '@mui/material';
import { useStore } from '../contexts/StoreContext';

// Printed with window.print(); index.css hides everything else on the page.
// Plain elements with fixed colors so it prints the same in light and dark mode.
const cell = { padding: '8px 0', borderBottom: '1px solid #E5E7EB' };

// `page` marks the copy that belongs to the open bill page, so printing a just-saved bill
// from the bill window does not print this one as well.
export default function InvoicePrint({ order, page = false }) {
  const { t, money, date, qty, settings } = useStore();
  if (!order) return null;

  const storeLines = [
    settings.storeAddress,
    settings.storePhone,
    settings.storeEmail,
    settings.storeVatNumber && `${t('vatNumber')}: ${settings.storeVatNumber}`,
  ].filter(Boolean);

  const customerLines = [
    order.companyName,
    order.vatNumber && `${t('vatNumber')}: ${order.vatNumber}`,
    [order.address, order.city].filter(Boolean).join(', '),
    order.phone,
    order.email,
  ].filter(Boolean);

  return (
    <Box className={page ? 'invoice-print invoice-print-page' : 'invoice-print'} sx={{ display: 'none', fontFamily: 'inherit', fontSize: 13, color: '#111827' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, fontStretch: '125%' }}>{settings.storeName}</div>
          {storeLines.map((line) => <div key={line} style={{ color: '#4B5563' }}>{line}</div>)}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 22, fontWeight: 700, fontStretch: '125%' }}>{t('invoiceTitle')}</div>
          <div style={{ color: '#5B5F70', fontWeight: 600, fontStretch: '75%', fontSize: 16 }}>No. {String(order.id).padStart(4, '0')}</div>
          <div style={{ color: '#4B5563' }}>{date(order.createdAt)}</div>
        </div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#5E636B' }}>{t('invoiceFor')}</div>
        <div style={{ fontWeight: 600 }}>{order.customerName}</div>
        {customerLines.map((line) => <div key={line}>{line}</div>)}
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ fontSize: 12, fontStretch: '75%', color: '#5E636B' }}>
            <th style={{ ...cell, textAlign: 'left', borderBottom: '2px solid #111827' }}>{t('name')}</th>
            <th style={{ ...cell, textAlign: 'right', borderBottom: '2px solid #111827' }}>{t('quantity')}</th>
            <th style={{ ...cell, textAlign: 'right', borderBottom: '2px solid #111827' }}>{t('price')}</th>
            <th style={{ ...cell, textAlign: 'right', borderBottom: '2px solid #111827' }}>{t('total')}</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id}>
              <td style={cell}>{item.name}</td>
              <td style={{ ...cell, textAlign: 'right' }}>{qty(item.quantity)} {item.unit}</td>
              <td style={{ ...cell, textAlign: 'right' }}>{money(item.price)}</td>
              <td style={{ ...cell, textAlign: 'right' }}>{money(item.price * item.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ marginLeft: 'auto', width: 280, marginTop: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
          <span>{t('subtotal')}</span><span>{money(order.subtotal)}</span>
        </div>
        {order.discountPercent > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span>{t('companyDiscount')} {order.discountPercent}%</span><span>−{money(order.discountAmount)}</span>
          </div>
        )}
        {order.vatIncluded && (
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
            <span>{t('vat')} {order.vatRate}%</span><span>{money(order.vatAmount)}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', marginTop: 4, borderTop: '2px solid #111827', fontWeight: 700, fontSize: 16 }}>
          <span>{t('total')}</span><span>{money(order.totalAmount)}</span>
        </div>
      </div>

      {order.notes && <div style={{ marginTop: 24, whiteSpace: 'pre-wrap' }}>{order.notes}</div>}
      {settings.invoiceFooter && (
        <div style={{ marginTop: 48, paddingTop: 12, borderTop: '1px solid #E5E7EB', color: '#6B7280', textAlign: 'center' }}>
          {settings.invoiceFooter}
        </div>
      )}
    </Box>
  );
}
