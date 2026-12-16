import { Component } from 'react'

/** Keeps one broken page from blanking the whole app. */
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card" style={{ textAlign: 'center', padding: 40 }}>
        <h2>Something went wrong on this page.</h2>
        <p className="muted">{String(this.state.error.message || this.state.error)}</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}
