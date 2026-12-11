
import { useState } from 'react'
import { supabase } from '../supabaseClient'
import { useNavigate } from 'react-router-dom'

function Login({ session }) {
    const navigate = useNavigate()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [isLogin, setIsLogin] = useState(true)
    const [message, setMessage] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()

        setMessage('')
        setLoading(true)

        try {
            if (isLogin) {
                const { error } =
                    await supabase.auth.signInWithPassword({
                        email,
                        password,
                    })

                if (error) throw error

                navigate('/dashboard', { replace: true })
            } else {
                // Create a new account
                const { data, error } =
                    await supabase.auth.signUp({
                        email,
                        password,
                    })

                if (error) throw error

                if (data.session) {
                    setMessage('Account created successfully!')
                } else {
                    setMessage(
                        'Account created! Please check your email to confirm your account.'
                    )
                }
            }
        } catch (error) {
            setMessage(error.message)
        } finally {
            setLoading(false)
        }
    }

    const toggleMode = () => {
        setIsLogin(!isLogin)
        setMessage('')
    }

    return (
        <div>
            <h2>{isLogin ? 'Login' : 'Sign Up'}</h2>

            <form onSubmit={handleSubmit}>
                <input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />

                <br /><br />

                <input
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    required
                />

                <br /><br />

                <button type="submit" disabled={loading}>
                    {loading
                        ? 'Please wait...'
                        : isLogin
                            ? 'Login'
                            : 'Create Account'}
                </button>
            </form>

            <p>
                {isLogin
                    ? "Don't have an account?"
                    : 'Already have an account?'}
            </p>

            <button type="button" onClick={toggleMode}>
                {isLogin ? 'Sign Up' : 'Login'}
            </button>

            {message && <p>{message}</p>}

            <hr />

            <p>
                {session
                    ? `Logged in as ${session.user.email}`
                    : 'Not logged in'}
            </p>
        </div>
    )
}

export default Login
