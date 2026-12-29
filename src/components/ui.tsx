import { useId, type ComponentProps } from 'react'

export function Brand() {
  return <span className="brand"><img src="/siftella.svg" alt="" />Siftella</span>
}

export function Button({variant = 'primary', className = '', type='button', ...rest}:
  ComponentProps<'button'> & {variant?: 'primary' | 'outline'}) {
  return <button className={`button ${variant} ${className}`} type={type} {...rest} />
}

export function Card({className='', ...rest}:ComponentProps<'section'>) {
  return <section className={`card ${className}`} {...rest} />
}

export function TextField({label, id, ...rest}:ComponentProps<'input'> & {label:string}) {
  const fallback = useId()
  return <div className="field">
    <label htmlFor={id ?? fallback}>{label}</label>
    <input id={id ?? fallback} {...rest} />
  </div>
}
