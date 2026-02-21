import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '@/api/client';
import { register } from '@/api/auth-service';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/store/auth-store';

const registerSchema = z
  .object({
    email: z.string().email('Please enter a valid email'),
    password: z.string().min(10, 'Password must be at least 10 characters'),
    confirmPassword: z.string().min(10, 'Confirm your password'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const mutation = useMutation({
    mutationFn: register,
    onSuccess: (session) => {
      setSession(session);
      toast.success('Account created');
      navigate('/', { replace: true });
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : 'Unable to create account right now.';
      toast.error(message);
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const { email, password } = values;
    await mutation.mutateAsync({ email, password });
  });

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>Register</CardTitle>
          <CardDescription>Create your account to submit verified reviews.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(event) => void onSubmit(event)} noValidate>
            <div className="space-y-1">
              <label htmlFor="register-email" className="text-sm font-medium">
                Email
              </label>
              <Input id="register-email" type="email" {...form.register('email')} />
              {form.formState.errors.email ? (
                <p className="text-sm text-red-600">{form.formState.errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label htmlFor="register-password" className="text-sm font-medium">
                Password
              </label>
              <Input id="register-password" type="password" {...form.register('password')} />
              {form.formState.errors.password ? (
                <p className="text-sm text-red-600">{form.formState.errors.password.message}</p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label htmlFor="register-confirm-password" className="text-sm font-medium">
                Confirm password
              </label>
              <Input id="register-confirm-password" type="password" {...form.register('confirmPassword')} />
              {form.formState.errors.confirmPassword ? (
                <p className="text-sm text-red-600">{form.formState.errors.confirmPassword.message}</p>
              ) : null}
            </div>

            {mutation.isError ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {mutation.error instanceof ApiError
                  ? mutation.error.message
                  : 'Unable to create account right now. Please try again.'}
              </p>
            ) : null}

            <Button type="submit" disabled={mutation.isPending} className="w-full">
              {mutation.isPending ? 'Creating account...' : 'Create account'}
            </Button>
          </form>
          <p className="mt-4 text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link to="/auth/login" className="text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
