import { forwardRef, useId } from 'react';
import styles from './TextField.module.scss';

// reusable text input component with label and accessible error state
// forwardRef passes the ref to the real <input>, so react-hook-form's register() can read and set its value
const TextField = forwardRef(function TextField({ label, error, id, className = '', ...inputProps }, ref) {
  // generate a unique id fallback to link the label, input, and error message
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className={`${styles.field} ${className}`}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      {/* render native input with validation aria attributes */}
      <input
        {...inputProps}
        ref={ref}
        id={inputId}
        className={error ? `${styles.input} ${styles.inputError}` : styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {/* show validation error message when present */}
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
});

export default TextField;
