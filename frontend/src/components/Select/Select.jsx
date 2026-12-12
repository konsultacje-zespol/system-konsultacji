import { forwardRef, useId } from 'react';
import styles from './Select.module.scss';

// reusable select dropdown component with label and accessible error state
// forwardRef passes the ref to the real <select>, so react-hook-form's register() can read and set its value
// (in React 18 a function component does not receive `ref` as a normal prop)
const Select = forwardRef(function Select({ label, error, id, className = '', children, ...selectProps }, ref) {
  // generate a unique id fallback to link the label, select, and error message
  const generatedId = useId();
  const selectId = id || generatedId;
  const errorId = `${selectId}-error`;

  return (
    <div className={`${styles.field} ${className}`}>
      <label htmlFor={selectId} className={styles.label}>
        {label}
      </label>
      {/* render native select with option children and validation aria attributes */}
      <select
        {...selectProps}
        ref={ref}
        id={selectId}
        className={error ? `${styles.select} ${styles.selectError}` : styles.select}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {children}
      </select>
      {/* show validation error message when present */}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
});

export default Select;
