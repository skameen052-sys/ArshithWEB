import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, Loader2, FolderKanban, ArrowLeft } from 'lucide-react';
import BrandLogo from '../../components/common/BrandLogo';
import PortalSwitcher from '../../components/common/PortalSwitcher';
import { authService } from '../../services/authService';
import '../../styles/auth.css';

export default function HrProjectsLogin() {
  const navigate = useNavigate();

  useEffect(() => {
    const role = localStorage.getItem('arshith_role');
    const user = localStorage.getItem('arshith_user');
    const token = localStorage.getItem('arshith_auth_token');
    if (role === 'hr_projects' && user && token) {
      navigate('/hr-projects/dashboard', { replace: true });
    } else if (role === 'hr' && user && token) {
      navigate('/hr/dashboard', { replace: true });
    }
  }, [navigate]);

  const [formData, setFormData] = useState({
    email: 'project.hr@arshith.com',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  const validate = () => {
    const newErrors = {};
    if (!formData.email.trim()) {
      newErrors.email = 'Project HR email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    if (!validate()) return;

    setIsLoading(true);
    setErrors((prev) => ({ ...prev, form: '' }));
    try {
      const res = await authService.hrProjectsLogin({
        email: formData.email,
        password: formData.password,
      });
      navigate('/hr-projects/dashboard');
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        form: err.message || 'Invalid Project HR credentials',
      }));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-container animate-fade-in">
        {/* Top Brand Logo */}
        <div className="auth-header">
          <BrandLogo size="compact" />
        </div>

        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
          <h1 className="auth-card-title" style={{ fontSize: '1.35rem', marginBottom: '2px' }}>
            Project HR Login
          </h1>
          <p className="auth-card-desc" style={{ marginBottom: 0 }}>
            Projects, Team Leaders, and Operations Allocation
          </p>
        </div>

        {/* Card */}
        <div className="auth-card">
          <PortalSwitcher active="hr-projects" />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '6px 10px',
              backgroundColor: '#f0fdf4',
              borderRadius: '8px',
              border: '1px solid #bbf7d0',
              marginBottom: '14px',
              fontSize: '0.78rem',
              color: '#166534',
              fontWeight: '600',
            }}
          >
            <FolderKanban size={14} />
            <span>Project Management & Team Leadership Portal</span>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            {errors.form && (
              <div
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  lineHeight: '1.45',
                  marginBottom: '16px',
                  textAlign: 'center',
                  fontWeight: '500',
                }}
              >
                {errors.form}
              </div>
            )}

            {/* Email Field */}
            <div className="form-group">
              <label className="form-label" htmlFor="proj-hr-email">
                Project HR Email
              </label>
              <div className="input-wrapper">
                <input
                  id="proj-hr-email"
                  type="email"
                  className={`form-input-auth ${errors.email ? 'form-input-error' : ''}`}
                  placeholder="project.hr@arshith.com"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (errors.email || errors.form) {
                      setErrors((prev) => ({ ...prev, email: '', form: '' }));
                    }
                  }}
                  disabled={isLoading}
                  autoComplete="email"
                />
              </div>
              {errors.email && <span className="input-error-msg">{errors.email}</span>}
            </div>

            {/* Password Field */}
            <div className="form-group">
              <label className="form-label" htmlFor="proj-hr-password">
                Password
              </label>
              <div className="input-wrapper">
                <input
                  id="proj-hr-password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-input-auth ${errors.password ? 'form-input-error' : ''}`}
                  placeholder="ProjectHr@123"
                  value={formData.password}
                  onChange={(e) => {
                    setFormData({ ...formData, password: e.target.value });
                    if (errors.password || errors.form) {
                      setErrors((prev) => ({ ...prev, password: '', form: '' }));
                    }
                  }}
                  disabled={isLoading}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="input-icon-right"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <span className="input-error-msg">{errors.password}</span>}
            </div>

            {/* Submit Button */}
            <div className="auth-button-stack" style={{ marginTop: '14px' }}>
              <button
                type="submit"
                className="btn-primary-purple"
                style={{ backgroundColor: '#0f766e', borderColor: '#0f766e' }}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>LOGGING IN...</span>
                  </>
                ) : (
                  'PROJECT HR LOGIN'
                )}
              </button>
            </div>
          </form>

          {/* Switchers Footer */}
          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Link
              to="/hr/login"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.8rem',
                color: '#0f766e',
                fontWeight: '600',
              }}
            >
              <ArrowLeft size={14} />
              <span>General HR Login</span>
            </Link>
            <Link
              to="/admin/login"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.8rem',
                color: '#6941c6',
                fontWeight: '600',
              }}
            >
              <span>Admin Login &rarr;</span>
            </Link>
          </div>
        </div>

        {/* Footer */}
        <footer className="auth-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
          <FolderKanban size={13} color="#64748b" />
          <span>Project Management Operations Personnel Only</span>
        </footer>
      </div>
    </div>
  );
}

