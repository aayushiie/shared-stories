import React from "react";
import { createBrowserRouter, RouterProvider, Outlet } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./components/Home";
import { FellowsWithPages } from "./components/Fellows";
import { TransitionProvider } from "./components/PageTransition";

const Layout = () => (
  <TransitionProvider ink="#2c2a45" defaultColor="#f7c6c7">
    <Navbar />
    <Outlet />
  </TransitionProvider>
);

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/fellows/*", element: <FellowsWithPages /> },
    ],
  },
]);

const App = () => <RouterProvider router={router} />;

export default App;