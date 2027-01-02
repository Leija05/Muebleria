import { Routes, Route, Navigate } from 'react-router-dom';
import { routes } from '@routes/routes';

export function App() {
  return (
    <Routes>
      {routes.map((route, index) => (
        <Route key={index} path={route.path} element={route.element}>
          {route.children?.map((child, childIndex) =>
            child.index ? (
              <Route key={childIndex} index element={child.element} />
            ) : (
              <Route key={childIndex} path={child.path} element={child.element} />
            )
          )}
        </Route>
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
