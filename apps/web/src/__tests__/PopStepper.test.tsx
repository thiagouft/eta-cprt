import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TREATMENT_POP_STEPS } from '@controle-eta/shared';
import { PopStepper } from '../components/pop/PopStepper';

describe('PopStepper', () => {
  it('enforces sequential step execution (locks step 02 until step 01 is done)', () => {
    const onToggle = vi.fn();
    const steps = TREATMENT_POP_STEPS.slice(0, 2);

    render(<PopStepper steps={steps} completedSteps={{}} onToggleStep={onToggle} />);

    const btn1 = screen.getByLabelText('Etapa 01');
    const btn2 = screen.getByLabelText('Etapa 02');

    expect(btn1).not.toBeDisabled();
    expect(btn2).toBeDisabled();

    fireEvent.click(btn1);
    expect(onToggle).toHaveBeenCalledWith('01');
  });
});
