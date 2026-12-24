"""Ridge multinomial competing risks plus conditional binary decision likelihood."""
import json, sys
import numpy as np
from scipy.optimize import minimize
from scipy.special import logsumexp, expit
data=json.load(sys.stdin)
# Each row has four possible stoppages and a zero-logit continuation.
# Share coefficients between corners, separate them by method.
X=np.array([[q['x'] for q in r] for r,y in data['stops']])
O=np.array([[q['offset'] for q in r] for r,y in data['stops']])
Y=np.eye(5)[[y for r,y in data['stops']]][:,:4]
n=X.shape[2]
# Penalties specified before scoring. Small samples get stronger shrinkage.
ridge=np.array([0.1,3,5,8,10,6,10,30,30,110,110]+[180]*(n-11))
def objective(u):
    w=u.reshape(2,n)
    logits=O+np.einsum('ijk,jk->ij',X,np.tile(w,(2,1)))
    normal=logsumexp(np.column_stack((logits,np.zeros(len(X)))),axis=1)
    val=normal.sum()-(Y*logits).sum()+0.5*(w*w*ridge).sum()
    err=np.exp(logits-normal[:,None])-Y
    grad=np.einsum('ij,ijk->jk',err,X).reshape(2,2,n).sum(axis=0)+w*ridge
    return val,grad.ravel()
opts={'maxiter':1000,'ftol':1e-13,'gtol':1e-7}
fit=minimize(objective,np.zeros(2*n),method='L-BFGS-B',jac=True,options=opts)
assert fit.success,fit.message
A=np.array([q['x'] for q,y in data['decisions']])
B=np.array([q['offset'] for q,y in data['decisions']])
D=np.array([y for q,y in data['decisions']])
def cards(w):
    logits=B+A@w
    reg=np.array([80,80]+[240]*(len(w)-2))
    return np.logaddexp(0,logits).sum()-D@logits+.5*(w*w*reg).sum(), A.T@(expit(logits)-D)+reg*w
c=minimize(cards,np.zeros(A.shape[1]),jac=True,method='L-BFGS-B',options=opts)
assert c.success,c.message
print(json.dumps({'stop':fit.x.reshape(2,n).tolist(),'decision':c.x.tolist()}))
