import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "leaflet/dist/leaflet.css";
import "./styles.css";
import App from "./App";

class Boundary extends React.Component<{ children: React.ReactNode }, { e?: Error }> {
  state: { e?: Error } = {};
  static getDerivedStateFromError(e: Error) { return { e }; }
  render() { return this.state.e ? <div className="card errbox" style={{ margin: 24 }}>UI error: {this.state.e.message}</div> : this.props.children; }
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><Boundary><HashRouter><App /></HashRouter></Boundary></React.StrictMode>);
