import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import SearchPage from '../app/search/page';

describe('SearchPage', () => {
  it('renders the filter form without passing null input values', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(<SearchPage />);

    expect(screen.getByPlaceholderText('Filter by vendor...')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Min')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Max')).toBeInTheDocument();
    expect(
      consoleErrorSpy.mock.calls.some(([message]) =>
        typeof message === 'string' && message.includes('value prop on input should not be null')
      )
    ).toBe(false);

    consoleErrorSpy.mockRestore();
  });
});
