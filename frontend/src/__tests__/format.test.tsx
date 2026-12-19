import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from '../components/UI';
import { formatAcres, formatINR, formatTonnes } from '../utils/format';

describe('Frontend Formatters & UI Components', () => {
  it('formats INR currency using Indian numbering system', () => {
    expect(formatINR(125000.5)).toContain('1,25,000.50');
    expect(formatINR(125000.5)).toContain('₹');
  });

  it('formats metric tonnes and acres accurately', () => {
    expect(formatTonnes(18.5)).toBe('18.50 MT');
    expect(formatTonnes(18.375)).toBe('18.375 MT');
    expect(formatAcres(6.5)).toBe('6.50 ac');
  });

  it('renders StatusBadge label', () => {
    render(<StatusBadge status="ACTIVE" />);
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
  });
});
