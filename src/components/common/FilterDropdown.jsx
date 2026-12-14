import React, { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Check } from "lucide-react";

/**
 * Accessible, responsive custom dropdown selector that stays constrained
 * within its container width on all viewports (no native <select> OS popup overflow).
 */
export function FilterDropdown({
  value,
  onChange,
  options = [],
  groups = [],
  placeholder = "Select option",
  ariaLabel,
  className = "",
  id,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const flatOptions = useMemo(() => {
    const list = [...options];
    if (Array.isArray(groups)) {
      groups.forEach((g) => {
        if (Array.isArray(g.options)) {
          list.push(...g.options);
        }
      });
    }
    return list;
  }, [options, groups]);

  const selectedOption = useMemo(
    () => flatOptions.find((opt) => String(opt.value) === String(value)),
    [flatOptions, value]
  );

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (val) => {
    if (onChange) onChange(val);
    setIsOpen(false);
  };

  const renderOption = (opt) => {
    const isSelected = String(opt.value) === String(value);
    return (
      <button
        key={String(opt.value)}
        type="button"
        role="option"
        aria-selected={isSelected}
        className={`rd-dropdown-option ${isSelected ? "is-selected" : ""}`}
        onClick={() => handleSelect(opt.value)}
      >
        <span className="rd-dropdown-option-label">{opt.label}</span>
        {isSelected && <Check size={14} className="rd-dropdown-check" aria-hidden="true" />}
      </button>
    );
  };

  return (
    <div
      ref={containerRef}
      id={id}
      className={`rd-dropdown ${isOpen ? "is-open" : ""} ${className}`.trim()}
    >
      <button
        type="button"
        className="rd-dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel || placeholder}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <span className="rd-dropdown-value">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`rd-dropdown-chevron ${isOpen ? "is-rotated" : ""}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="rd-dropdown-menu" role="listbox" aria-label={ariaLabel || placeholder}>
          {options.map(renderOption)}

          {groups.map((group) => (
            <div key={group.label} className="rd-dropdown-group">
              <div className="rd-dropdown-group-label">{group.label}</div>
              {(group.options || []).map(renderOption)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default FilterDropdown;
